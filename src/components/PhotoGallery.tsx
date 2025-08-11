import React from 'react';
import { StyleSheet, View, Image, FlatList, TouchableOpacity, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '../theme';

interface Photo {
  url: string;
  timestamp: string;
  geoTag: string;
}

interface PhotoGalleryProps {
  photos?: Photo[];
}

const PhotoGallery: React.FC<PhotoGalleryProps> = ({ photos = [] }) => {
  if (photos.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <MaterialCommunityIcons name="camera" size={48} color={theme.colors.placeholder} />
        <Text style={styles.emptyText}>No photos captured yet</Text>
        <Text style={styles.emptySubtext}>Tap the Capture button to take a photo</Text>
      </View>
    );
  }

  const renderPhotoItem = ({ item, index }: { item: Photo; index: number }) => (
    <View style={styles.photoItem}>
      <Image source={{ uri: item.url }} style={styles.photo} />
      <View style={styles.photoInfo}>
        <View style={styles.infoRow}>
          <MaterialCommunityIcons name="clock-outline" size={14} color={theme.colors.placeholder} />
          <Text style={styles.infoText}>
            {new Date(item.timestamp).toLocaleString()}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <MaterialCommunityIcons name="map-marker" size={14} color={theme.colors.placeholder} />
          <Text style={styles.infoText}>{item.geoTag}</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.deleteButton}>
        <MaterialCommunityIcons name="delete" size={20} color="white" />
      </TouchableOpacity>
    </View>
  );

  return (
    <FlatList
      data={photos}
      keyExtractor={(item, index) => index.toString()}
      renderItem={renderPhotoItem}
      numColumns={2}
      columnWrapperStyle={styles.photoGrid}
      contentContainerStyle={styles.photoList}
    />
  );
};

const styles = StyleSheet.create({
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 8,
    borderStyle: 'dashed',
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '500',
    marginTop: 16,
    color: theme.colors.placeholder,
  },
  emptySubtext: {
    fontSize: 14,
    color: theme.colors.placeholder,
    marginTop: 4,
    textAlign: 'center',
  },
  photoList: {
    paddingTop: 8,
  },
  photoGrid: {
    justifyContent: 'space-between',
  },
  photoItem: {
    width: '48%',
    marginBottom: 16,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
    elevation: 2,
  },
  photo: {
    width: '100%',
    height: 120,
    resizeMode: 'cover',
  },
  photoInfo: {
    padding: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    color: theme.colors.placeholder,
    marginLeft: 4,
    flex: 1,
  },
  deleteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default PhotoGallery;